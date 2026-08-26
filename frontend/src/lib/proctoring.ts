import { FaceLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";

export interface ProctoringState {
  isCentered: boolean;
  isLookingAway: boolean;
  faceDetected: boolean;
  multipleFaces: boolean;
  eyeGazeOffScreen: boolean; // NEW: Strict iris/pupil tracking
  gazeDirection: string | null; // NEW: "left", "right", "up", "down"
}

let faceLandmarker: FaceLandmarker | null = null;
let runningMode: "IMAGE" | "VIDEO" = "VIDEO";

export async function initFaceLandmarker() {
  if (faceLandmarker) return faceLandmarker;

  const filesetResolver = await FilesetResolver.forVisionTasks(
    "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm"
  );

  faceLandmarker = await FaceLandmarker.createFromOptions(filesetResolver, {
    baseOptions: {
      modelAssetPath: "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
      delegate: "GPU",
    },
    outputFaceBlendshapes: false,
    runningMode: runningMode,
    numFaces: 2,
  });

  return faceLandmarker;
}

/**
 * Enhanced iris/pupil tracking to detect eye gaze direction even when head is straight.
 * Uses MediaPipe iris landmarks (468-477) to calculate precise gaze vector.
 */
function calculateEyeGaze(landmarks: any[]): { isOffScreen: boolean; direction: string | null } {
  // MediaPipe Face Landmarker provides iris landmarks:
  // Left eye iris: landmarks[468-472] (center is 468)
  // Right eye iris: landmarks[473-477] (center is 473)
  // Left eye corners: landmarks[33] (outer), landmarks[133] (inner)
  // Right eye corners: landmarks[263] (outer), landmarks[362] (inner)

  const leftIrisCenter = landmarks[468];
  const rightIrisCenter = landmarks[473];

  const leftEyeOuter = landmarks[33];
  const leftEyeInner = landmarks[133];
  const rightEyeOuter = landmarks[263];
  const rightEyeInner = landmarks[362];

  // Calculate eye width for normalization
  const leftEyeWidth = Math.abs(leftEyeOuter.x - leftEyeInner.x);
  const rightEyeWidth = Math.abs(rightEyeOuter.x - rightEyeInner.x);

  // Calculate iris position relative to eye corners (normalized -1 to 1)
  // Horizontal gaze (left/right detection)
  const leftIrisX = (leftIrisCenter.x - leftEyeInner.x) / leftEyeWidth;
  const rightIrisX = (rightIrisCenter.x - rightEyeInner.x) / rightEyeWidth;
  const avgHorizontalGaze = (leftIrisX + rightIrisX) / 2;

  // Vertical gaze (up/down detection)
  // Using eye top/bottom landmarks: top = 159 (left), 386 (right), bottom = 145 (left), 374 (right)
  const leftEyeTop = landmarks[159];
  const leftEyeBottom = landmarks[145];
  const rightEyeTop = landmarks[386];
  const rightEyeBottom = landmarks[374];

  const leftEyeHeight = Math.abs(leftEyeTop.y - leftEyeBottom.y);
  const rightEyeHeight = Math.abs(rightEyeTop.y - rightEyeBottom.y);

  const leftIrisY = (leftIrisCenter.y - leftEyeTop.y) / leftEyeHeight;
  const rightIrisY = (rightIrisCenter.y - rightEyeTop.y) / rightEyeHeight;
  const avgVerticalGaze = (leftIrisY + rightIrisY) / 2;

  // STRICT THRESHOLDS for gaze detection
  // Horizontal: -0.3 to 0.7 is "on screen", outside is "looking away"
  // Vertical: 0.3 to 0.7 is "on screen", outside is "looking away"

  let isOffScreen = false;
  let direction: string | null = null;

  // Horizontal detection (stricter thresholds)
  if (avgHorizontalGaze < 0.35) {
    isOffScreen = true;
    direction = "left";
  } else if (avgHorizontalGaze > 0.65) {
    isOffScreen = true;
    direction = "right";
  }

  // Vertical detection (stricter thresholds)
  if (avgVerticalGaze < 0.35) {
    isOffScreen = true;
    direction = direction ? `${direction}-up` : "up";
  } else if (avgVerticalGaze > 0.65) {
    isOffScreen = true;
    direction = direction ? `${direction}-down` : "down";
  }

  return { isOffScreen, direction };
}

export function evaluateProctoring(
  videoElement: HTMLVideoElement,
  timestamp: number
): ProctoringState {
  const defaultState: ProctoringState = {
    isCentered: false,
    isLookingAway: false,
    faceDetected: false,
    multipleFaces: false,
    eyeGazeOffScreen: false,
    gazeDirection: null,
  };

  if (!faceLandmarker || videoElement.readyState < 2) {
    return defaultState;
  }

  const results = faceLandmarker.detectForVideo(videoElement, timestamp);

  if (!results.faceLandmarks || results.faceLandmarks.length === 0) {
    return { ...defaultState, faceDetected: false };
  }

  if (results.faceLandmarks.length > 1) {
    return { ...defaultState, faceDetected: true, multipleFaces: true };
  }

  const landmarks = results.faceLandmarks[0];

  // Basic face landmarks
  const nose = landmarks[1];
  const leftEye = landmarks[33];
  const rightEye = landmarks[263];
  const chin = landmarks[152];
  const forehead = landmarks[10];

  // 1. Check if face is centered in the frame
  const isCenteredX = nose.x > 0.35 && nose.x < 0.65;
  const isCenteredY = nose.y > 0.25 && nose.y < 0.75;
  const isCentered = isCenteredX && isCenteredY;

  // 2. Check head pose (yaw / pitch) - for head turning detection
  const leftEyeDist = Math.hypot(nose.x - leftEye.x, nose.y - leftEye.y, nose.z - leftEye.z);
  const rightEyeDist = Math.hypot(nose.x - rightEye.x, nose.y - rightEye.y, nose.z - rightEye.z);

  const ratio = Math.max(leftEyeDist, rightEyeDist) / Math.min(leftEyeDist, rightEyeDist);
  const isHeadTurnedX = ratio > 1.8; // Stricter threshold (was 2.0)

  const topDist = Math.hypot(nose.x - forehead.x, nose.y - forehead.y, nose.z - forehead.z);
  const bottomDist = Math.hypot(nose.x - chin.x, nose.y - chin.y, nose.z - chin.z);
  const pitchRatio = Math.max(topDist, bottomDist) / Math.min(topDist, bottomDist);
  const isHeadTurnedY = pitchRatio > 2.2; // Stricter threshold (was 2.5)

  const isHeadTurned = isHeadTurnedX || isHeadTurnedY;

  // 3. NEW: Strict iris/pupil gaze tracking (detects eye movement even when head is straight)
  const { isOffScreen: eyeGazeOffScreen, direction: gazeDirection } = calculateEyeGaze(landmarks);

  // Combined detection: head turning OR eye gaze off-screen
  const isLookingAway = isHeadTurned || eyeGazeOffScreen;

  return {
    isCentered,
    isLookingAway,
    faceDetected: true,
    multipleFaces: false,
    eyeGazeOffScreen,
    gazeDirection,
  };
}

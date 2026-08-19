import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate } from "react-router-dom";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { authApi } from "@/api/endpoints";
import { extractErrorMessage } from "@/api/client";
import { useAuthStore } from "@/store/authStore";

interface FormValues {
  email: string;
  password: string;
}

export default function Login() {
  const { register, handleSubmit, formState } = useForm<FormValues>();
  const [serverError, setServerError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const setAuth = useAuthStore((s) => s.setAuth);
  const navigate = useNavigate();

  const onSubmit = async (values: FormValues) => {
    setServerError(null);
    setLoading(true);
    try {
      const { data } = await authApi.login(values);
      useAuthStore.getState().setAuth(data.access_token, { id: "", email: values.email, full_name: "" });
      const me = await authApi.me();
      setAuth(data.access_token, me.data);
      navigate("/dashboard");
    } catch (err) {
      setServerError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto flex max-w-md flex-col px-6 py-24">
      <h1 className="font-display text-3xl font-semibold">Welcome back</h1>
      <p className="mt-2 text-sm text-slate-400">Log in to continue your interview prep.</p>

      <Card className="mt-8">
        <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
          <Input
            label="Email"
            type="email"
            placeholder="you@example.com"
            {...register("email", { required: "Email is required" })}
            error={formState.errors.email?.message}
          />
          <Input
            label="Password"
            type="password"
            placeholder="••••••••"
            {...register("password", { required: "Password is required" })}
            error={formState.errors.password?.message}
          />
          {serverError && <p className="text-sm text-red-400">{serverError}</p>}
          <Button type="submit" loading={loading} className="mt-2 w-full">
            Log in
          </Button>
        </form>
      </Card>

      <p className="mt-6 text-center text-sm text-slate-400">
        No account yet?{" "}
        <Link to="/register" className="text-accent-400 hover:underline">
          Create one
        </Link>
      </p>
    </div>
  );
}

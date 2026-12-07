import type { Metadata } from "next";
import Login from "@/Frontend/Sign/Login";

export const metadata: Metadata = {
  title: "Sign In | adstudioX • Pentalcloud Consulting",
  description:
    "Sign in to the adstudioX workspace to manage connected social channels, BYOS storage connectors, and unified analytics.",
};

export default function LoginPage() {
  return <Login />;
}

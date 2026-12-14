import { Suspense } from "react";
import { RequireAuth } from "@/components/Guard";
import { ProfilePicker } from "@/components/Profiles";

export const metadata = { title: "Choose profile" };
export default function Page() { return <RequireAuth><Suspense><ProfilePicker /></Suspense></RequireAuth>; }

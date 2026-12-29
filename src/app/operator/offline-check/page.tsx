"use client";

import { useEffect, useState } from "react";
import { CheckSheet } from "@/components/CheckSheet";

export default function OfflineCheckPage() {
  const [machineId, setMachineId] = useState("");

  useEffect(() => {
    const parts = window.location.pathname.split("/").filter(Boolean);
    const id = parts[0] === "operator" && parts[1] === "check" ? parts[2] : "";
    setMachineId(id ? decodeURIComponent(id) : "");
  }, []);

  if (!machineId) return <p>Loading the saved check sheet…</p>;
  return <CheckSheet operatorMode initialMachineId={machineId} />;
}

"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { LockedCheckSheet } from "@/components/LockedCheckSheet";
import { api } from "@/lib/api";
import type { PrestartCheckDetail } from "@/lib/types";

export default function OperatorCheckDetailPage() {
  const params = useParams<{ id: string }>();
  const [check, setCheck] = useState<PrestartCheckDetail | null>(null);
  useEffect(() => {
    api<{ check: PrestartCheckDetail }>(`/api/checks/${params.id}`).then((data) => setCheck(data.check));
  }, [params.id]);
  if (!check) return <p>Loading check…</p>;
  return <LockedCheckSheet check={check} driver={null} machine={null} operatorMode />;
}

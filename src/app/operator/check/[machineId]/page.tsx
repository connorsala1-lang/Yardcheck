import { CheckSheet } from "@/components/CheckSheet";

export default async function OperatorCheckPage({
  params,
  searchParams,
}: {
  params: Promise<{ machineId: string }>;
  searchParams: Promise<{ driver?: string }>;
}) {
  const { machineId } = await params;
  const query = await searchParams;
  return (
    <CheckSheet
      operatorMode
      initialMachineId={decodeURIComponent(machineId)}
      initialDriverId={query.driver ?? "DRV-01"}
    />
  );
}

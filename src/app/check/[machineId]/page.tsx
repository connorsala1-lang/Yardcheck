import { CheckSheet } from "@/components/CheckSheet";

export default async function MachineCheckPage({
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
      initialMachineId={decodeURIComponent(machineId)}
      initialDriverId={query.driver}
    />
  );
}

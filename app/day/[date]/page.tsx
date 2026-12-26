import { DayView } from "@/components/DayView";

export default async function Page({ params }: { params: Promise<{ date: string }> }) {
  const { date } = await params;
  return <DayView key={date} date={date} />;
}

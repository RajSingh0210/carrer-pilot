import { Skeleton } from "@/components/ui/skeleton";

export const PageSkeleton = ({ label }: { label: string }) => (
  <div role="status" aria-label={label} className="grid gap-6">
    <Skeleton className="h-10 w-64 max-w-full rounded-md" />
    <Skeleton className="h-52" />
    <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
      {Array.from({ length: 4 }, (_, index) => (
        <Skeleton key={index} className="h-32" />
      ))}
    </div>
    <Skeleton className="h-72" />
  </div>
);

import { AlertCircle } from "lucide-react";
import { Button } from "./Button";

export function ErrorState({
  title = "Unable to load data",
  message = "Something went wrong while fetching this section.",
  onRetry,
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-rose-200/80 bg-rose-50/40 px-6 py-10 text-center dark:border-rose-900/50 dark:bg-rose-950/20">
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-rose-100 text-rose-600 dark:bg-rose-950 dark:text-rose-400">
        <AlertCircle className="h-5 w-5" />
      </div>
      <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
        {title}
      </h3>
      <p className="mt-1 max-w-md text-xs text-zinc-600 dark:text-zinc-400">
        {message}
      </p>
      {onRetry ? (
        <Button variant="secondary" size="sm" onClick={onRetry} className="mt-4">
          Try again
        </Button>
      ) : null}
    </div>
  );
}

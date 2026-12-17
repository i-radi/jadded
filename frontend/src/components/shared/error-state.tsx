import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";

interface ErrorStateProps {
  title?: string;
  description?: string;
  traceId?: string;
  onRetry?: () => void;
}

export function ErrorState({
  title = "Unable to load content",
  description = "An unexpected error occurred. Please try again.",
  traceId,
  onRetry,
}: ErrorStateProps) {
  return (
    <Card className="mx-auto w-full max-w-md border-destructive/30">
      <CardHeader className="items-center text-center">
        <div className="mb-2 flex size-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
          <AlertTriangle className="size-6" />
        </div>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className="text-center">
        <p className="text-sm text-muted-foreground">{description}</p>
        {traceId ? (
          <p className="mt-3 rounded-md bg-muted px-2.5 py-1 font-mono text-xs text-muted-foreground">
            Trace ID: {traceId}
          </p>
        ) : null}
      </CardContent>
      {onRetry ? (
        <CardFooter className="justify-center">
          <Button onClick={onRetry} variant="outline">
            <RotateCcw className="size-4" />
            Try Again
          </Button>
        </CardFooter>
      ) : null}
    </Card>
  );
}

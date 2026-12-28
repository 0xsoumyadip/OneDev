import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export function PromptCard({
  prompt,
  description = "User-supplied instructions used as the primary task for this run.",
}: {
  prompt: string | null;
  description?: string;
}) {
  if (!prompt) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Custom prompt</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        <p className="border-l-2 border-primary/40 pl-3 text-[13px] leading-relaxed whitespace-pre-wrap text-muted-foreground">
          {prompt}
        </p>
      </CardContent>
    </Card>
  );
}

import { Sparkles } from "lucide-react";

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
        <CardTitle>
          <Sparkles className="size-4 text-primary" />
          Custom task prompt
        </CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        <p className="border-l-2 border-primary/50 pl-3 text-sm leading-relaxed whitespace-pre-wrap text-zinc-300">
          {prompt}
        </p>
      </CardContent>
    </Card>
  );
}

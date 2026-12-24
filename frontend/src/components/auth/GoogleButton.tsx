import { useEffect, useRef, useState } from "react";
import { showGoogleButton } from "@/lib/google";

interface GoogleButtonProps {
  clientId: string;
  onCredential: (credential: string) => void;
}

export default function GoogleButton({ clientId, onCredential }: GoogleButtonProps) {
  const parentRef = useRef<HTMLDivElement>(null);
  // Google's button outlives the render that created it, so it needs the live handler.
  const handlerRef = useRef(onCredential);
  const [hasFailed, setHasFailed] = useState(false);

  useEffect(() => {
    handlerRef.current = onCredential;
  });

  useEffect(() => {
    const parent = parentRef.current;
    if (!parent) return;
    showGoogleButton(parent, clientId, (credential) => handlerRef.current(credential)).catch(() =>
      setHasFailed(true),
    );
  }, [clientId]);

  if (hasFailed)
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Google sign-in could not be loaded. You can use your email address instead.
      </p>
    );

  return <div ref={parentRef} className="flex min-h-11 items-center justify-center" />;
}

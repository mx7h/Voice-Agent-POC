import { useState, type ComponentProps } from "react";
import { Eye, EyeOff } from "lucide-react";
import TextField from "../common/TextField";

export default function PasswordField(props: Omit<ComponentProps<typeof TextField>, "type">) {
  const [isVisible, setIsVisible] = useState(false);
  const Icon = isVisible ? EyeOff : Eye;

  return (
    <div className="relative">
      <TextField required type={isVisible ? "text" : "password"} className="pr-12" {...props} />
      {/* Sits on the input: below the 1.25rem label and its margin. */}
      <button
        type="button"
        onClick={() => setIsVisible(!isVisible)}
        aria-label={isVisible ? "Hide characters" : "Show characters"}
        className="absolute right-0 top-6 inline-flex h-11 w-11 items-center justify-center rounded-md text-muted-foreground hover:text-foreground"
      >
        <Icon aria-hidden className="h-4 w-4" />
      </button>
    </div>
  );
}

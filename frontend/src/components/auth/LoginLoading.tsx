import Loading from "@/components/common/Loading";
import { useAppSelector } from "@/redux/hooks";

// Takes the place of everything that depends on who the visitor is, until the backend has said so.
export default function LoginLoading() {
  const isUnreachable = useAppSelector((s) => s.auth.isUnreachable);

  return (
    <Loading
      label={isUnreachable ? "The server is not answering yet. Trying again..." : undefined}
    />
  );
}

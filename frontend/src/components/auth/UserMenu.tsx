import { ChartColumn, LogOut, UserRound } from "lucide-react";
import toast from "react-hot-toast";
import { Link } from "react-router-dom";
import { authApi } from "@/api/auth.api";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { forgetVisitor } from "@/lib/storage";
import { useAppDispatch, useAppSelector } from "@/redux/hooks";
import { openSignIn, signedOut } from "@/redux/slices/authSlice";

export default function UserMenu() {
  const dispatch = useAppDispatch();
  const { isReady, user } = useAppSelector((s) => s.auth);
  const isInCall = useAppSelector((s) => s.transcript.status !== "idle");

  const signOut = async () => {
    try {
      await authApi.signOut();
      forgetVisitor();
      dispatch(signedOut());
      toast.success("You are signed out");
    } catch {
      toast.error("Could not sign you out. Please try again.");
    }
  };

  // Keeps the place free, so that the header does not jump.
  if (!isReady) return <span aria-hidden className="h-11 w-11" />;

  if (!user)
    return (
      <Button
        variant="outline"
        className="h-11 min-w-11 px-2.5 sm:h-9 sm:px-3"
        onClick={() => dispatch(openSignIn())}
      >
        <UserRound aria-hidden />
        <span className="sr-only sm:not-sr-only">Sign in</span>
      </Button>
    );

  const label = user.name || user.email;

  return (
    // Not modal: the page behind stays usable and does not lose its scrollbar.
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        aria-label={`Account menu of ${label}`}
        className="inline-flex h-11 w-11 items-center justify-center rounded-full"
      >
        <Avatar className="h-8 w-8">
          {user.picture && <AvatarImage src={user.picture} alt="" referrerPolicy="no-referrer" />}
          <AvatarFallback className="bg-primary text-sm font-medium text-primary-foreground">
            {label.charAt(0).toUpperCase()}
          </AvatarFallback>
        </Avatar>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="font-normal">
          <p className="truncate font-medium">{label}</p>
          <p className="truncate text-xs text-muted-foreground">{user.email}</p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild className="min-h-10">
          <Link to="/account">
            <UserRound aria-hidden />
            Account
          </Link>
        </DropdownMenuItem>
        {user.isAdmin && (
          <DropdownMenuItem asChild className="min-h-10">
            <Link to="/analytics">
              <ChartColumn aria-hidden />
              Analytics
            </Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem className="min-h-10" disabled={isInCall} onSelect={() => void signOut()}>
          <LogOut aria-hidden />
          {isInCall ? "End your call to sign out" : "Sign out"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

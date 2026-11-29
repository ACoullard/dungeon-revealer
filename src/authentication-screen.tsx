import * as React from "react";
import type { ApiFetch } from "./dm-area/fetch-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BackgroundImageContainer } from "./background-image-container";
import { BrandLogoText } from "./brand-logo-text";
import { buildUrl } from "./public-url";

export const AuthenticationScreen = (props: {
  onAuthenticate: (password: string) => void;
  requiredRole: "DM" | "PC";
  fetch: ApiFetch;
}): React.ReactElement => {
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const roleName = props.requiredRole === "DM" ? "DM" : "Player";

  return (
    <BackgroundImageContainer>
      <BrandLogoText />
      <form
        className="flex flex-col gap-4 rounded-xl bg-background/90 p-6 shadow-xl backdrop-blur"
        onSubmit={async (ev) => {
          ev.preventDefault();
          setError(null);
          const result = await props
            .fetch("/auth", {
              headers: { Authorization: `Bearer ${password}` },
            })
            .then((res) => res.json());
          if (
            result.data.role === props.requiredRole ||
            result.data.role === "DM"
          ) {
            props.onAuthenticate(password);
          } else {
            setError("The password is invalid. Please try again.");
            setPassword("");
          }
        }}
      >
        <div className="flex flex-col gap-2">
          <Label htmlFor="password">{roleName} Password</Label>
          <Input
            id="password"
            className="bg-background"
            type="password"
            autoComplete="current-password"
            autoFocus
            value={password}
            aria-invalid={error !== null}
            aria-describedby={error ? "password-error" : undefined}
            onChange={(ev) => setPassword(ev.target.value)}
          />
          {error ? (
            <p id="password-error" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
        </div>
        <Button type="submit">Log In</Button>
        <a
          className="self-end text-sm text-muted-foreground underline-offset-4 hover:underline"
          href={buildUrl(props.requiredRole === "DM" ? "/" : "/dm")}
        >
          {props.requiredRole === "DM"
            ? "Go to the player view"
            : "Go to the DM view"}
        </a>
      </form>
    </BackgroundImageContainer>
  );
};

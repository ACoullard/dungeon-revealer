import * as React from "react";
import { graphql, useFragment } from "react-relay";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { chatSettings_data$key } from "./__generated__/chatSettings_data.graphql";
import { useResetState } from "../hooks/use-reset-state";
import { useChangeNameMutation } from "./change-name-mutation";
import { useSoundSettings } from "../sound-settings";

const ChatSettingsFragment = graphql`
  fragment chatSettings_data on User {
    id
    name
  }
`;

export const ChatSettings = (props: { data: chatSettings_data$key }) => {
  const data = useFragment(ChatSettingsFragment, props.data);
  const [name, setValue] = useResetState(data.name, [data.name]);
  const changeName = useChangeNameMutation();
  const soundSettings = useSoundSettings();

  return (
    <div className="flex flex-col gap-6">
      <form
        className="flex flex-col gap-2"
        onSubmit={(ev) => {
          ev.preventDefault();
          changeName({ name });
        }}
      >
        <Label htmlFor="chat-name">Name</Label>
        <div className="flex gap-2">
          <Input
            id="chat-name"
            value={name}
            onChange={(ev) => {
              setValue(ev.target.value);
            }}
            onKeyDown={(ev) => ev.stopPropagation()}
          />
          <Button type="submit">
            <Check /> Save
          </Button>
        </div>
      </form>
      <div className="flex flex-col gap-2">
        <Label>Chat sound</Label>
        <ToggleGroup
          type="single"
          variant="outline"
          className="w-full"
          value={soundSettings.value}
          onValueChange={(value) => {
            if (value === "all" || value === "dice-only" || value === "none") {
              soundSettings.setValue(value);
            }
          }}
        >
          <ToggleGroupItem value="all" className="flex-1">
            All
          </ToggleGroupItem>
          <ToggleGroupItem value="dice-only" className="flex-1">
            Dice only
          </ToggleGroupItem>
          <ToggleGroupItem value="none" className="flex-1">
            None
          </ToggleGroupItem>
        </ToggleGroup>
      </div>
    </div>
  );
};

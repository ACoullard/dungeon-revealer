import * as React from "react";
import { BackgroundImageContainer } from "./background-image-container";
import { BrandLogoText } from "./brand-logo-text";

export const SplashScreen = (props: { text?: string }): React.ReactElement => (
  <BackgroundImageContainer>
    <BrandLogoText />
    <p className="text-center text-xl font-bold text-white drop-shadow">
      {props.text}
    </p>
  </BackgroundImageContainer>
);

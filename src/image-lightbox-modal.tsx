import React from "react";
import { Modal } from "./modal";
import styled from "@emotion/styled";

const LightBoxImage = styled.img`
  max-width: 90vw;
  max-height: 90vh;
  overflow: scroll;
`;

const ButtonBackground = styled.button`
  all: unset;
  display: block;
`;

export const ImageLightBoxModal: React.FC<
  React.PropsWithChildren<{
    src: string;
    close: () => void;
  }>
> = ({ src, close }) => {
  return (
    <Modal onClickOutside={close} onPressEscape={close}>
      <ButtonBackground onClick={(ev) => ev.stopPropagation()}>
        <LightBoxImage src={src} />
      </ButtonBackground>
    </Modal>
  );
};

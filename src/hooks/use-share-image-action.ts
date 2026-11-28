import { graphql, useMutation } from "react-relay";

const UseShareImageAction_ShareImageMutation = graphql`
  mutation useShareImageAction_shareImageMutation($input: ShareImageInput!) {
    shareImage(input: $input)
  }
`;

export const useShareImageAction = () => {
  const [mutate] = useMutation(UseShareImageAction_ShareImageMutation);

  return (imageId: string) => mutate({ variables: { input: { imageId } } });
};

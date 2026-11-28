/**
 * Normalizes the input of a plugin whose input is `{ value }`. leva hands such
 * plugins only the value itself, although their input type is the object.
 */
export const normalizeValue = <TValue>(input: { value: TValue }) => ({
  value: input as unknown as TValue,
});

export type SectionFormProps = {
  submitLabel: string;
  /** Runs after the API has stored the section. */
  onSaved: () => void | Promise<void>;
};

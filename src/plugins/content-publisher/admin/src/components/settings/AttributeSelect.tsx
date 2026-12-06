import { Box, Field, SingleSelect, SingleSelectOption } from '@strapi/design-system';

// A dropdown of attribute names. Clearing it stores null, which the server reads as
// "this field is not mapped" and skips at publish time.

// A field inside a component is stored as `seo.canonicalURL` and shown as `seo › canonicalURL`.
const labelOf = (name: string) => name.split('.').join(' › ');
const AttributeSelect = ({ name, label, required, hint, value, attributes, onChange }: any) => (
  <Box width="100%">
    <Field.Root name={name} hint={hint}>
      <Field.Label required={required}>{label}</Field.Label>
      <SingleSelect
        placeholder="Not mapped"
        value={value}
        clearLabel="Clear"
        onClear={() => onChange(null)}
        onChange={(next: string | number) => onChange(String(next))}
      >
        {attributes.map((attribute: any) => (
          <SingleSelectOption key={attribute.name} value={attribute.name}>
            {labelOf(attribute.name)}
          </SingleSelectOption>
        ))}
      </SingleSelect>
      <Field.Hint />
    </Field.Root>
  </Box>
);

export default AttributeSelect;

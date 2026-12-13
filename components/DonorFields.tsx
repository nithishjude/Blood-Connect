import { AreaSelect, BloodSelect, Field } from './ui';

export default function DonorFields() {
  return (
    <>
      <Field label="Full name" wide><input className="input" name="name" autoComplete="name" required /></Field>
      <Field label="Email"><input className="input" name="email" type="email" autoComplete="email" required /></Field>
      <Field label="Phone"><input className="input" name="phone" type="tel" autoComplete="tel" placeholder="98765 43210" required /></Field>
      <Field label="Blood type"><BloodSelect placeholder="Select" required /></Field>
      <Field label="Age"><input className="input" name="age" type="number" min={18} max={65} required /></Field>
      <Field label="Area"><AreaSelect placeholder="Select" required /></Field>
      <Field label="Address"><input className="input" name="address" autoComplete="street-address" required /></Field>
      <Field label="Password (8 characters or more)" wide><input className="input" name="password" type="password" minLength={8} autoComplete="new-password" required /></Field>
    </>
  );
}

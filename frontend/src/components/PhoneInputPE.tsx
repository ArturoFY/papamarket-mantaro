interface PhoneInputPEProps {
  value: string;
  onChange: (fullPeruPhone: string) => void;
  required?: boolean;
  placeholder?: string;
  id?: string;
}

/**
 * Input de celular peruano con prefijo fijo +51 que solo acepta 9 dígitos numéricos.
 */
export function PhoneInputPE({
  value,
  onChange,
  required = true,
  placeholder = '987654321',
  id,
}: PhoneInputPEProps) {
  const digitsOnly = value.replace(/\D/g, '');
  const localDigits = digitsOnly.startsWith('51')
    ? digitsOnly.slice(2, 11)
    : digitsOnly.slice(0, 9);

  const handleChange = (raw: string) => {
    const clean = raw.replace(/\D/g, '').slice(0, 9);
    onChange(clean ? `+51${clean}` : '+51');
  };

  return (
    <div className="phone-pe-input">
      <span className="phone-pe-prefix" aria-hidden="true">
        +51
      </span>
      <input
        id={id}
        type="tel"
        inputMode="numeric"
        pattern="9[0-9]{8}"
        maxLength={9}
        required={required}
        value={localDigits}
        onChange={(e) => handleChange(e.target.value)}
        placeholder={placeholder}
        title="Ingresa 9 dígitos iniciando en 9"
      />
    </div>
  );
}

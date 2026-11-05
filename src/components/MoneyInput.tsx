export function MoneyInput({
  value,
  onChange,
  ...props
}: Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange"> & {
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <input
      {...props}
      inputMode="numeric"
      value={value ? value.toLocaleString("ko-KR") : ""}
      onChange={(event) =>
        onChange(Number(event.target.value.replaceAll(",", "")) || 0)
      }
      className="input text-right tabular-nums"
    />
  );
}
export function won(value: number) {
  return `${value.toLocaleString("ko-KR")}원`;
}

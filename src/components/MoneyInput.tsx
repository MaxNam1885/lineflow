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
/**
 * 빈칸과 0원을 구분하는 금액 입력. 빈칸이면 null(아직 모름), 0을 넣으면 0원이다.
 */
export function OptionalMoneyInput({
  value,
  onChange,
  className = "",
  ...props
}: Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange"> & {
  value: number | null;
  onChange: (value: number | null) => void;
}) {
  return (
    <input
      placeholder="미입력"
      {...props}
      inputMode="numeric"
      value={value === null ? "" : value.toLocaleString("ko-KR")}
      onChange={(event) => {
        const digits = event.target.value.replace(/[^0-9]/g, "");
        onChange(digits === "" ? null : Number(digits));
      }}
      className={`input text-right tabular-nums ${className}`}
    />
  );
}
export function won(value: number) {
  return `${value.toLocaleString("ko-KR")}원`;
}

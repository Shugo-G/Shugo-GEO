const COLORES = ['#f5222d', '#faad14', '#1677ff', '#52c41a', '#eb2f96', '#722ed1', '#13c2c2', '#fa8c16'];

/** Papelitos que caen sobre la tarjeta (posiciones fijas: se ve igual en cada render). */
export function Confeti() {
  return (
    <span className="confeti" aria-hidden="true">
      {Array.from({ length: 22 }, (_, i) => (
        <i
          key={i}
          style={{
            left: `${(i * 47) % 100}%`,
            background: COLORES[i % COLORES.length],
            animationDelay: `${((i * 0.43) % 3).toFixed(2)}s`,
            animationDuration: `${(2.6 + ((i * 0.37) % 1.6)).toFixed(2)}s`,
            width: i % 3 === 0 ? 5 : 7,
            height: i % 3 === 0 ? 9 : 5,
          }}
        />
      ))}
    </span>
  );
}

/** Cinta "¡Feliz cumpleaños!" debajo del estado, centrada. */
export function ListonCumple() {
  return (
    <span className="liston-cumple" aria-label="Feliz cumpleaños">
      <span>¡Feliz cumpleaños!</span>
    </span>
  );
}

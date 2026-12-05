import { Star } from 'lucide-react';

// Estrelas de 1 a 5. Sem `aoEscolher` só mostra a nota; com ele vira um seletor.
export default function Estrelas({ valor = 0, aoEscolher, tamanho = 16, className = '' }) {
  const nota = Math.round(Number(valor) || 0);
  if (!aoEscolher) {
    return (
      <span className={`inline-flex items-center gap-0.5 ${className}`} role="img" aria-label={`${nota} de 5 estrelas`}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Star key={n} size={tamanho} className={n <= nota ? 'fill-ouro-400 text-ouro-400' : 'text-tinta-200'} />
        ))}
      </span>
    );
  }
  return (
    <span className={`inline-flex items-center gap-1 ${className}`} role="radiogroup" aria-label="Sua nota">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={n === nota}
          aria-label={`${n} ${n === 1 ? 'estrela' : 'estrelas'}`}
          onClick={() => aoEscolher(n)}
          className="grid place-items-center rounded-lg p-1 transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-marca-500"
        >
          <Star size={tamanho} className={n <= nota ? 'fill-ouro-400 text-ouro-400' : 'text-tinta-300'} />
        </button>
      ))}
    </span>
  );
}

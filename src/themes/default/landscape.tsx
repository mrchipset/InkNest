function ridge(start: number, h: number[]) {
  let path = "M" + start + " 300";
  for (let i = 0; i < (h.length - 1) * 24; i++) {
    const n = Math.floor(i / 24),
      t = i / 24 - n;
    const y =
      h[n] * (1 - t) +
      h[n + 1] * t +
      3 * (Math.sin(i * 0.71) + Math.sin(i * 0.29) + Math.sin(i * 8.4));
    path +=
      "L" +
      Math.round(start + ((1000 - start) * i) / ((h.length - 1) * 24 - 1)) +
      " " +
      Math.round(y);
  }
  return path + "V300Z";
}
export function Landscape() {
  return (
    <svg
      className="ink-art"
      viewBox="0 0 1000 300"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="mist" x2="0" y2="1">
          <stop stopColor="currentColor" />
          <stop offset="1" stopColor="currentColor" stopOpacity=".05" />
        </linearGradient>
        <path
          id="pine"
          d="M0 0l-4 13 2-1-6 11 4-1-7 12 7-2-10 13 12-2 1 7h2l1-7 11 2-8-12 6 2-7-14 4 3-6-13 2 2Z"
        />
      </defs>
      <circle cx="655" cy="88" r="39" fill="#e48254" />
      <g fill="url(#mist)">
        <path
          opacity=".26"
          d={ridge(
            0,
            [
              172, 138, 165, 118, 152, 137, 150, 114, 128, 92, 114, 81, 100, 66,
              99,
            ],
          )}
        />
        <path
          opacity=".39"
          d={ridge(
            0,
            [
              128, 154, 136, 172, 158, 193, 151, 181, 142, 160, 124, 138, 76,
              129, 110,
            ],
          )}
        />
        <path
          opacity=".59"
          d={ridge(430, [235, 204, 195, 161, 182, 123, 148, 100, 74, 49, 85])}
        />
      </g>
      <g fill="currentColor">
        <path
          opacity=".42"
          d={ridge(0, [126, 144, 118, 177, 156, 193, 197, 223, 237, 249, 250])}
        />
        <path
          opacity=".61"
          d={ridge(600, [244, 221, 201, 192, 143, 164, 124, 119, 78])}
        />
        <path d="M0 221H1000V300H0Z" fill="var(--sky)" />
        {Array.from({ length: 90 }, (_, i) => (
          <ellipse
            key={i}
            cx={(i * 187) % 1000}
            cy={222 + ((i * 33) % 79)}
            rx={6 + (i % 31)}
            ry=".7"
            opacity=".17"
          />
        ))}
        <path
          d="M0 170Q246 177 317 221L485 229H0ZM1000 155Q882 203 812 204L720 229 636 235H1000Z"
          opacity=".8"
        />
        {Array.from({ length: 86 }, (_, i) => {
          const x = (i * 107) % 300;
          return (
            <use
              key={i}
              href="#pine"
              transform={`translate(${1000 - x} ${241 - 0.22 * (300 - x)}) scale(${((0.1 + (i % 13) * 0.007) * (300 - x)) / 43}) translate(0 -45)`}
            />
          );
        })}
        <path d="M1000 212 906 235 838 246 761 250 861 253 802 265 679 282 508 300H1000Z" />
        {[810, 850, 874, 903, 920, 951, 969, 995].map((x, i) => (
          <use
            key={x}
            href="#pine"
            transform={`translate(${x} ${268 - i * 3}) scale(${0.5 + i * 0.22 + (i % 3) * 0.28}) translate(0 -45)`}
          />
        ))}
        <path d="M442 256q36 6 76-1l-11 7h-52ZM477 253v-44q-5 20-22 43ZM480 219v33h12Z" />
        <path d="M443 80q11-1 15 5 3-10 16-12-11 5-15 17-6-8-16-10M489 59q9-1 12 4 3-8 12-9-8 4-11 13-6-6-13-8M504 94q7 0 10 4 4-8 12-8-9 4-11 12Z" />
      </g>
    </svg>
  );
}

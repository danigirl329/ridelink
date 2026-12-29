export default function Terrain() {
  return (
    <svg aria-hidden="true" className="terrain" viewBox="0 0 500 540">
      <rect width="500" height="540" fill="#eae6cc" />
      <path
        fill="#c2cfac"
        d="M0 0H500V89Q350 60 320 180T170 242Q84 222 0 320Z M500 240Q370 216 330 340T130 540H500Z"
      />
      <g fill="none" stroke="#647b56" strokeOpacity=".43">
        {Array.from({ length: 29 }, (_, i) => (
          <g key={i}>
            <path
              transform={`translate(${-i * 9} ${i * 12})`}
              d="M-100 34C74 -80 112 124 247 24S402 -109 800 -115"
            />
            <path
              transform={`translate(${i * 8} ${i * 10})`}
              d="M-300 640C40 412 120 514 219 335S352 322 400 208 510 218 620 48"
            />
          </g>
        ))}
      </g>
      <g fill="none" strokeLinecap="round">
        <path
          stroke="#95bec0"
          strokeWidth="17"
          d="M-10 162Q140 96 154 202T274 348 341 449 411 560"
        />
        <path
          stroke="#fffae9"
          strokeWidth="7"
          d="M-10 507 174 340Q200 320 238 325L403 337 520 410M202 328 280 202 240 -10"
        />
        <path
          id="trail"
          stroke="#fff9e8"
          strokeWidth="12"
          d="M89 426Q107 365 166 352T217 294C180 237 304 311 320 242S246 209 293 171L405 91"
        />
        <use href="#trail" stroke="#bc4920" strokeWidth="6" />
      </g>
      {[
        [89, 426],
        [405, 91],
      ].map(([x, y]) => (
        <circle
          key={x}
          cx={x}
          cy={y}
          r="11"
          fill="#183d32"
          stroke="white"
          strokeWidth="5"
        />
      ))}
      <g fill="#36513e" fontFamily="monospace" letterSpacing="2" fontSize="13">
        <text x="42" y="462">
          START
        </text>
        <text x="368" y="63">
          FINISH
        </text>
        <text x="30" y="49">
          N
        </text>
      </g>
      <path d="M35 58 25 91 35 84 45 91Z" fill="#183d32" />
    </svg>
  );
}

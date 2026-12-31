import next from "eslint-config-next/core-web-vitals";
const config = [
  ...next,
  { ignores: ["test-results/**"] },
  { rules: { "@next/next/no-img-element": "off" } },
];
export default config;

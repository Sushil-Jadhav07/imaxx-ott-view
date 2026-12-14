import next from "eslint-config-next";
export default [...next, { rules: { "react-hooks/set-state-in-effect": "off", "react-hooks/purity": "off", "react-hooks/refs": "off", "@next/next/no-img-element": "off" } }];

module.exports = {
  env: {
    es6: true,
    node: true,
  },
  parserOptions: {
    "ecmaVersion": 2022,
  },
  extends: [
    "eslint:recommended",
    "google",
  ],
  rules: {
    "no-restricted-globals": ["error", "name", "length"],
    "prefer-arrow-callback": "error",
    "quotes": ["error", "double", {"allowTemplateLiterals": true}],
    "max-len": "off",
    "require-jsdoc": "off",
    "no-control-regex": "off",
    "block-spacing": "off",
    "brace-style": "off",
    "operator-linebreak": "off",
    "no-multiple-empty-lines": "off",
    "quote-props": "off",
  },
  overrides: [
    {
      files: ["**/*.spec.*"],
      env: {
        mocha: true,
      },
      rules: {},
    },
    {
      files: ["proPayments.js"],
      rules: {
        "max-len": "off",
        "require-jsdoc": "off",
      },
    },
  ],
  globals: {},
};

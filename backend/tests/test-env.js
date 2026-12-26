// Keep automated integration tests isolated from the developer's production .env.
// dotenv does not override existing process variables, so this is applied first via --import.
process.env.DATA_MODE = "local";

#!/usr/bin/env node

// npm `bin` entry. Runs the CLI unconditionally: a bin must never silently do nothing.
// Sets `process.exitCode` rather than calling `process.exit`, so buffered stdout is flushed.
import process from "node:process";
import { runCli } from "./cli.ts";

process.exitCode = runCli(process.argv.slice(2));

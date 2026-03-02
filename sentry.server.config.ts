import * as Sentry from "@sentry/nextjs";
import { sharedServerSentryConfig } from "./sentry.shared.config";

Sentry.init(sharedServerSentryConfig);


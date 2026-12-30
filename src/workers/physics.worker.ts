/// <reference lib="webworker" />

import {
  PhysicsWorkerRuntime
} from "../physics/PhysicsWorker";

import type {
  PhysicsWorkerRequest
} from "../physics/PhysicsWorkerProtocol";

const workerScope =
  self as DedicatedWorkerGlobalScope;

const runtime = new PhysicsWorkerRuntime(
  (response, transfer = []) => {
    workerScope.postMessage(response, transfer);
  }
);

workerScope.onmessage = (
  event: MessageEvent<PhysicsWorkerRequest>
) => {
  runtime.enqueue(event.data);
};
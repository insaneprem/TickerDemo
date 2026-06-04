import * as grpc from '@grpc/grpc-js';
import * as protoLoader from '@grpc/proto-loader';
import path from 'path';
import { CONFIG } from '../config';

const PROTO_PATH = path.resolve(__dirname, '../../../proto/quantumtrade.proto');

const packageDefinition = protoLoader.loadSync(PROTO_PATH, {
  keepCase: true,
  longs: String,
  enums: String,
  defaults: true,
  oneofs: true,
});

const proto = grpc.loadPackageDefinition(packageDefinition) as any;
const rawClient = new proto.quantumtrade.MatchingEngine(
  CONFIG.engineGrpcUrl,
  grpc.credentials.createInsecure()
);

function promisify<TReq, TRes>(method: Function): (req: TReq) => Promise<TRes> {
  return (req: TReq) =>
    new Promise((resolve, reject) => {
      method.call(rawClient, req, (err: any, res: TRes) => {
        if (err) reject(err);
        else resolve(res);
      });
    });
}

export const engineClient = {
  submitOrder: promisify(rawClient.SubmitOrder),
  cancelOrder: promisify(rawClient.CancelOrder),
  getDepth: promisify(rawClient.GetDepth),
};

import type {
  ConflictDecisionRequest,
  DeviceWithStatus,
  HostKeyPrompt,
  ReceivedItemSummary,
  TransferItem
} from './types'
import { IpcEventChannels, type IpcEventChannel } from './ipc-contract'

export interface IpcEventPayloadMap {
  [IpcEventChannels.deviceStatusChanged]: DeviceWithStatus
  [IpcEventChannels.transferUpdated]: TransferItem
  [IpcEventChannels.transferProgress]: TransferItem
  [IpcEventChannels.conflictDecisionRequired]: ConflictDecisionRequest
  [IpcEventChannels.hostKeyPromptRequired]: HostKeyPrompt
  [IpcEventChannels.itemsReceived]: ReceivedItemSummary
}

export type IpcEventPayload<C extends IpcEventChannel> = IpcEventPayloadMap[C]

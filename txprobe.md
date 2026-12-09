# ESPN transaction probe

Run: 2026-12-09T18:47:07.929Z

## 2022
Account: alt
- A whole season, no filter: 0 txns; none
- B whole season, all types filter: non-JSON
- C per week 0-18, no filter: 732 txns; DRAFT/EXECUTED=192, ROSTER/EXECUTED=28, TRADE_PROPOSAL/CANCELED=53, TRADE_DECLINE/EXECUTED=13, FREEAGENT/EXECUTED=132, WAIVER/EXECUTED=101, FUTURE_ROSTER/EXECUTED=111, WAIVER/FAILED_INVALIDPLAYERSOURCE=35, WAIVER/CANCELED=21, WAIVER/PENDING=22, TRADE_PROPOSAL/PENDING=11, WAIVER/FAILED_PLAYERALREADYDROPPED=3, TRADE_ACCEPT/EXECUTED=7, TRADE_ACCEPT/undefined=2, WAIVER/FAILED_ROSTERLIMIT=1
- D activity feed: non-JSON
- Trade-type records in C: 86
  - sample: {"type":"TRADE_PROPOSAL","status":"CANCELED","wk":1,"scoringPeriodId":1,"items":[{"type":"TRADE","from":4,"to":1},{"type":"TRADE","from":4,"to":1},{"type":"TRADE","from":1,"to":4},{"type":"TRADE","from":1,"to":4}]}
  - sample: {"type":"TRADE_DECLINE","status":"EXECUTED","wk":1,"scoringPeriodId":1,"items":[]}
  - sample: {"type":"TRADE_PROPOSAL","status":"CANCELED","wk":1,"scoringPeriodId":1,"items":[{"type":"TRADE","from":1,"to":4},{"type":"TRADE","from":1,"to":4},{"type":"TRADE","from":4,"to":1},{"type":"TRADE","from":4,"to":1}]}

## 2023
Account: alt
- A whole season, no filter: 0 txns; none
- B whole season, all types filter: non-JSON
- C per week 0-18, no filter: 516 txns; DRAFT/EXECUTED=192, FREEAGENT/EXECUTED=103, TRADE_PROPOSAL/CANCELED=14, TRADE_PROPOSAL/PENDING=13, WAIVER/EXECUTED=66, ROSTER/EXECUTED=26, WAIVER/PENDING=16, WAIVER/FAILED_INVALIDPLAYERSOURCE=16, FUTURE_ROSTER/EXECUTED=51, WAIVER/FAILED_ROSTERLIMIT=1, WAIVER/FAILED_PLAYERALREADYDROPPED=1, WAIVER/CANCELED=5, TRADE_DECLINE/EXECUTED=11, TRADE_ACCEPT/EXECUTED=1
- D activity feed: non-JSON
- Trade-type records in C: 39
  - sample: {"type":"TRADE_PROPOSAL","status":"CANCELED","wk":1,"scoringPeriodId":1,"items":[{"type":"TRADE","from":7,"to":3},{"type":"TRADE","from":3,"to":7},{"type":"TRADE","from":7,"to":3}]}
  - sample: {"type":"TRADE_PROPOSAL","status":"PENDING","wk":1,"scoringPeriodId":1,"items":[{"type":"TRADE","from":7,"to":3},{"type":"TRADE","from":3,"to":7},{"type":"TRADE","from":7,"to":3}]}
  - sample: {"type":"TRADE_PROPOSAL","status":"PENDING","wk":2,"scoringPeriodId":2,"items":[{"type":"TRADE","from":11,"to":3},{"type":"TRADE","from":3,"to":11},{"type":"TRADE","from":3,"to":11}]}

## 2024
Account: primary
- A whole season, no filter: 0 txns; none
- B whole season, all types filter: non-JSON
- C per week 0-18, no filter: 560 txns; DRAFT/EXECUTED=192, WAIVER/EXECUTED=74, TRADE_PROPOSAL/CANCELED=7, TRADE_PROPOSAL/PENDING=2, WAIVER/FAILED_INVALIDPLAYERSOURCE=20, FREEAGENT/EXECUTED=130, FUTURE_ROSTER/EXECUTED=81, ROSTER/EXECUTED=22, TRADE_DECLINE/EXECUTED=5, WAIVER/PENDING=15, WAIVER/CANCELED=3, WAIVER/FAILED_ROSTERLIMIT=5, TRADE_ACCEPT/undefined=2, TRADE_ACCEPT/EXECUTED=2
- D activity feed: non-JSON
- Trade-type records in C: 18
  - sample: {"type":"TRADE_PROPOSAL","status":"CANCELED","wk":1,"scoringPeriodId":1,"items":[{"type":"TRADE","from":3,"to":1},{"type":"TRADE","from":1,"to":3},{"type":"TRADE","from":1,"to":3},{"type":"TRADE","from":1,"to":3}]}
  - sample: {"type":"TRADE_PROPOSAL","status":"PENDING","wk":1,"scoringPeriodId":1,"items":[{"type":"TRADE","from":3,"to":1},{"type":"TRADE","from":1,"to":3},{"type":"TRADE","from":1,"to":3},{"type":"TRADE","from":1,"to":3}]}
  - sample: {"type":"TRADE_DECLINE","status":"EXECUTED","wk":2,"scoringPeriodId":2,"items":[]}


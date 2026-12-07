# Kit reference contracts (v1 step F)

**Kit reference code, not audited, not for production.** These contracts exist
so the kit can execute the calldata its adapters build, in an in-memory EVM,
and check each prediction (success, revert data, digest) against what really
happens.

They start from each spec's own reference code where it exists (EIP texts are
CC0) and fill the gaps the specs leave open. Every file says which section it
follows and where it departs from it, and why.

Two rules apply to all of them, because the dry run places each contract's
runtime code directly at the Scenario's address (decision F4):

- No constructors and no `immutable` variables: placing code never runs a
  constructor, and immutables live in the code itself. Setup happens in an
  `initialize` function instead.
- They implement the kit's default mapping choices only (decision F6).

Compiled with solc-js 0.8.28 for the Cancun EVM (`pnpm --filter
@ezkl-erc-zkml/adapters compile-contracts`); a test fails if the committed
bytecode in `src/contracts/compiled.ts` drifts from these sources.

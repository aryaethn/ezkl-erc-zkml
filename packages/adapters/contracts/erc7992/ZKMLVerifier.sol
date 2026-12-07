// SPDX-License-Identifier: CC0-1.0
pragma solidity ^0.8.20;

import "./IERCZKMLRegistry.sol";
import "./IERCZKMLVerifier.sol";

/// EZKL's generated Halo2 verifier (examples/tiny-linear/artifacts/Verifier.sol).
interface IHalo2Verifier {
    function verifyProof(bytes calldata proof, uint256[] calldata instances)
        external
        returns (bool);
}

// Kit reference verifier. Follows ERC-7992's "Reference Implementation"
// (pinned 4c496a2b), with these changes:
//
// 1. Compile fixes. As written, the reference does not compile:
//    - it reverts ModelDeprecated(modelId), which is not in scope here; the
//      verifier interface declares VerificationRefused_ModelDeprecated (used);
//    - `IERCZKMLRegistry public immutable override registry` cannot override
//      `registry() returns (address)`; here it returns the address.
// 2. initialize() instead of a constructor, and no immutables: the dry run
//    places this code at the Scenario's address (decision F4).
// 3. The dispatch the reference leaves as `_dummyVerify` is real, for EZKL
//    (proofSystemId of "ezkl-halo2-kzg-bn254-v1"), with the kit's rules D2-D4:
//    proof = abi.encode(bytes proof, uint256[] instances, bytes32 nonce).
//    The checks run in the SAME ORDER as the kit's adapter (erc7992.ts), so
//    the first failure, and so the revert, is the same.
// 4. Model binding: vkHash -> the Halo2 verifier contract holding that key,
//    set at initialize. A vkHash with no verifier is ModelMismatch.
contract ZKMLVerifier is IERCZKMLVerifier {
    /// bytes4(keccak256("ezkl-halo2-kzg-bn254-v1")): the kit's D1.
    bytes4 public constant EZKL_PROOF_SYSTEM = 0xe7c18c5f;
    uint256 private constant BN254_FIELD_MODULUS =
        21888242871839275222246405745257275088548364400416034343698204186575808495617;

    address public override registry;
    mapping(bytes32 => address) public verifierForVk;

    function initialize(address registry_, bytes32 vkHash, address halo2Verifier)
        external
    {
        require(registry == address(0), "initialized");
        registry = registry_;
        verifierForVk[vkHash] = halo2Verifier;
    }

    function verifyInference(
        uint256 modelId,
        bytes32 inputCommitment,
        bytes calldata output,
        bytes calldata proof
    ) external override {
        (IERCZKMLRegistry.ModelCommitment memory cm, bool deprecated,) =
            IERCZKMLRegistry(registry).getModel(modelId);

        // 1. model-status
        if (deprecated) revert VerificationRefused_ModelDeprecated(modelId);
        // 2. proof-system
        if (cm.proofSystemId != EZKL_PROOF_SYSTEM)
            revert UnsupportedProofSystem(cm.proofSystemId);
        // 3. instance-layout: [input hash, ...outputs], all field elements.
        //    Undecodable evidence reverts with no data, as abi.decode does.
        (bytes memory zkProof, uint256[] memory instances, bytes32 nonce) =
            abi.decode(proof, (bytes, uint256[], bytes32));
        if (instances.length < 2) revert();
        for (uint256 i = 0; i < instances.length; i++)
            if (instances[i] >= BN254_FIELD_MODULUS) revert();
        // 4. input-binding (D3)
        if (keccak256(abi.encode("ZKML_INPUT_V1", bytes32(instances[0]), nonce))
            != inputCommitment) revert InputCommitmentMismatch();
        // 5. output-binding (D4): output = abi.encode(uint256[] outputs)
        uint256[] memory outputs = new uint256[](instances.length - 1);
        for (uint256 i = 1; i < instances.length; i++) outputs[i - 1] = instances[i];
        if (keccak256(output) != keccak256(abi.encode(outputs)))
            revert OutputMismatch();
        // 6. model-binding: the verifier that holds this model's key
        address halo2 = verifierForVk[cm.vkHash];
        if (halo2 == address(0)) revert ModelMismatch();
        // 7. proof-verified
        bool ok;
        try IHalo2Verifier(halo2).verifyProof(zkProof, instances) returns (bool result) {
            ok = result;
        } catch {
            ok = false; // EZKL's verifier reverts on an invalid proof
        }
        if (!ok) revert InvalidProof();

        emit InferenceVerified(modelId, inputCommitment, output, msg.sender);
    }

    function proofSystemOf(uint256 modelId) external view override returns (bytes4) {
        (IERCZKMLRegistry.ModelCommitment memory cm,,) =
            IERCZKMLRegistry(registry).getModel(modelId);
        return cm.proofSystemId;
    }
}

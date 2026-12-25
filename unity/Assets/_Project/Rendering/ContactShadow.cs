// Feeds the paw positions to the contact shadow quad and keeps it under the pet.
using UnityEngine;

namespace KdmvPets.Pet
{
    [RequireComponent(typeof(Renderer))]
    public sealed class ContactShadow : MonoBehaviour
    {
        [SerializeField] private Transform pet;
        [Tooltip("The four paw bones.")]
        [SerializeField] private Transform[] paws = new Transform[4];
        [Tooltip("Paw bone height when standing, so a planted paw counts as touching.")]
        [SerializeField] private float pawBoneHeight = 0.05f;
        [SerializeField] private float floorY = 0f;

        private static readonly int Paws = Shader.PropertyToID("_Paws");
        private readonly Vector4[] positions = new Vector4[4];
        private Renderer quad;
        private MaterialPropertyBlock block;

        private void Awake()
        {
            quad = GetComponent<Renderer>();
            block = new MaterialPropertyBlock();
        }

        private void LateUpdate()
        {
            transform.position = new Vector3(pet.position.x, floorY, pet.position.z);
            for (int i = 0; i < positions.Length; i++)
            {
                Vector3 p = i < paws.Length && paws[i] != null ? paws[i].position : new Vector3(0f, 1000f, 0f);
                positions[i] = new Vector4(p.x, p.y - pawBoneHeight, p.z, 0f);
            }
            block.SetVectorArray(Paws, positions);
            quad.SetPropertyBlock(block);
        }
    }
}

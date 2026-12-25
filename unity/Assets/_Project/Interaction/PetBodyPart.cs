using UnityEngine;

namespace KdmvPets.Pet
{
    /// <summary>Put on each pettable collider.</summary>
    [RequireComponent(typeof(Collider))]
    public sealed class PetBodyPart : MonoBehaviour
    {
        public enum Region { Head, Back, Other }
        public Region region = Region.Back;
    }
}

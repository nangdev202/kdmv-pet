// Utility AI with no UnityEngine dependency: easy to unit test and to tune in the Inspector.
using System;

namespace KdmvPets.Pet
{
    public enum PetAction { Idle, Wander, SeekCursor, Sit, Stretch, Nap, Eat, Play, Enjoy }

    /// <summary>All 0..1. Hunger 1 = starving; the others 1 = plenty.</summary>
    [Serializable]
    public struct PetNeeds
    {
        public float hunger, energy, affection, curiosity;
    }

    [Serializable]
    public class BrainSettings
    {
        // Change per second (sped up for testing; divide by 10 to 50 for real life).
        public float hungerGain = 0.004f, energyDrain = 0.003f, energyRestore = 0.04f;
        public float affectionDrain = 0.003f, curiosityGain = 0.008f;
        public float thinkInterval = 0.25f;
        public float switchMargin = 0.12f;
        public float napBelow = 0.2f, wakeAbove = 0.95f;
        public float stretchAfterIdle = 45f;
    }

    public struct Senses
    {
        public bool cursorMoving, foodAvailable, playRequested;
        /// <summary>Still walking to the food: the eating timer has not started.</summary>
        public bool travellingToFood;
    }

    public sealed class PetBrain
    {
        private readonly BrainSettings s;
        private readonly Random random;
        private PetNeeds needs;
        private float elapsed, untilThink, idleTime, petted;

        public PetAction Current { get; private set; }
        public PetNeeds Needs { get { return needs; } set { needs = value; } }
        public event Action<PetAction, PetAction> Changed; // from, to
        /// <summary>A meal was finished (an interrupted one does not count).</summary>
        public event Action Ate;

        public PetBrain(BrainSettings settings, int seed = 0)
        {
            s = settings;
            random = new Random(seed);
            needs = new PetNeeds { hunger = 0.25f, energy = 0.9f, affection = 0.7f, curiosity = 0.4f };
        }

        public void Petted()
        {
            petted = 2f;
            needs.affection = Clamp(needs.affection + 0.05f);
            untilThink = 0f;
        }

        /// <summary>Higher interrupts lower at once. Equal or lower waits its turn.</summary>
        private static int Priority(PetAction a)
        {
            switch (a)
            {
                case PetAction.Eat:
                case PetAction.Play:
                case PetAction.Enjoy: return 2;
                case PetAction.Nap:
                case PetAction.Stretch: return 1;
                default: return 0;
            }
        }

        private static float MinSeconds(PetAction a)
        {
            switch (a)
            {
                case PetAction.Nap: return 6f;
                case PetAction.Eat: return 4f;
                case PetAction.Stretch: return 1.8f;
                case PetAction.Enjoy: return 1.5f;
                default: return 3f;
            }
        }

        /// <summary>Actions that end by themselves after this long.</summary>
        private static float MaxSeconds(PetAction a)
        {
            switch (a)
            {
                case PetAction.Eat: return 4f;
                case PetAction.Play: return 6f;
                case PetAction.Stretch: return 1.8f;
                case PetAction.Nap: return float.PositiveInfinity;
                default: return 8f;
            }
        }

        private float Score(PetAction a, Senses senses)
        {
            float tired = 1f - needs.energy;
            switch (a)
            {
                case PetAction.Idle: return 0.2f;
                case PetAction.Wander: return (0.12f + 0.3f * needs.curiosity) * needs.energy;
                case PetAction.SeekCursor:
                    return senses.cursorMoving
                        ? Math.Max(0.6f * needs.curiosity, 0.8f * (1f - needs.affection)) * needs.energy : 0f;
                case PetAction.Sit: return needs.hunger > 0.6f ? 0.5f * needs.hunger : 0.18f * tired; // sits and begs
                case PetAction.Stretch: return idleTime > s.stretchAfterIdle ? 0.6f : 0f;
                case PetAction.Nap:
                    bool sleepy = needs.energy < s.napBelow || (Current == PetAction.Nap && needs.energy < s.wakeAbove);
                    return sleepy ? 0.8f + 0.2f * tired : 0f;
                case PetAction.Eat: return senses.foodAvailable && needs.hunger > 0.2f ? 0.5f + 0.5f * needs.hunger : 0f;
                case PetAction.Play: return senses.playRequested && needs.energy > 0.2f ? 0.9f : 0f;
                case PetAction.Enjoy: return petted > 0f && Current != PetAction.Nap ? 0.95f : 0f; // strokes do not wake it
                default: return 0f;
            }
        }

        public void Tick(float dt, Senses senses)
        {
            UpdateNeeds(dt);
            elapsed += dt;
            petted = Math.Max(0f, petted - dt);
            if (Current == PetAction.Eat && senses.travellingToFood) elapsed = 0f;
            idleTime = Current == PetAction.Idle || Current == PetAction.Sit ? idleTime + dt : idleTime;
            untilThink -= dt;

            bool finished = elapsed >= MaxSeconds(Current);
            if (!finished && untilThink > 0f) return;
            untilThink = s.thinkInterval;

            // Stretching (including waking up) always completes.
            if (Current == PetAction.Stretch && !finished) return;

            // A meal or a game that has run its course must not be picked again at once.
            bool done = finished && (Current == PetAction.Eat || Current == PetAction.Play);
            if (done && Current == PetAction.Eat)
            {
                needs.hunger = Clamp(needs.hunger - 0.6f);
                Ate?.Invoke();
                senses.foodAvailable = false;
            }

            PetAction best = PetAction.Idle;
            float bestScore = 0f;
            foreach (PetAction a in (PetAction[])Enum.GetValues(typeof(PetAction)))
            {
                if (done && a == Current) continue;
                float score = Score(a, senses) * (0.95f + 0.1f * (float)random.NextDouble());
                if (score > bestScore) { best = a; bestScore = score; }
            }

            if (!finished)
            {
                if (best == Current) return;
                bool urgent = Priority(best) > Priority(Current) && bestScore > 0.3f;
                bool bored = elapsed >= MinSeconds(Current) && bestScore > Score(Current, senses) + s.switchMargin;
                if (!urgent && !bored) return;
            }
            // Every exit from a nap goes through a stretch.
            if (Current == PetAction.Nap && best != PetAction.Nap) best = PetAction.Stretch;
            Switch(best);
        }

        /// <summary>Loud wake-up from outside (e.g. the user calls the pet).</summary>
        public void Wake()
        {
            if (Current != PetAction.Nap) return;
            needs.energy = Math.Max(needs.energy, 0.3f);
            Switch(PetAction.Stretch);
        }

        private void Switch(PetAction next)
        {
            PetAction previous = Current;
            Current = next;
            elapsed = 0f;
            if (next == PetAction.Stretch || next == PetAction.Wander) idleTime = 0f;
            if (next != previous) Changed?.Invoke(previous, next);
        }

        private void UpdateNeeds(float dt)
        {
            bool asleep = Current == PetAction.Nap;
            needs.hunger = Clamp(needs.hunger + s.hungerGain * (asleep ? 0.25f : 1f) * dt);
            needs.energy = Clamp(needs.energy + (asleep ? s.energyRestore : -s.energyDrain) * dt);
            needs.affection = Clamp(needs.affection - (asleep ? 0f : s.affectionDrain) * dt);
            bool exploring = Current == PetAction.Wander || Current == PetAction.SeekCursor;
            needs.curiosity = Clamp(needs.curiosity + (exploring ? -0.04f : s.curiosityGain) * dt);
        }

        private static float Clamp(float v) { return v < 0f ? 0f : v > 1f ? 1f : v; }
    }
}

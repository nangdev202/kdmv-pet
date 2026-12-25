using NUnit.Framework;

namespace KdmvPets.Pet.Tests
{
    public class PetBrainTests
    {
        private static void Run(PetBrain brain, float seconds, Senses senses = default)
        {
            for (int i = 0; i < seconds * 60; i++) brain.Tick(1f / 60f, senses);
        }

        private static PetBrain With(float hunger = 0.2f, float energy = 0.9f, float affection = 0.7f, float curiosity = 0.3f)
        {
            var brain = new PetBrain(new BrainSettings(), 1);
            brain.Needs = new PetNeeds { hunger = hunger, energy = energy, affection = affection, curiosity = curiosity };
            return brain;
        }

        [Test]
        public void TiredPetNapsAndPettingDoesNotWakeIt()
        {
            PetBrain brain = With(energy: 0.1f);
            Run(brain, 1f);
            brain.Petted();
            Run(brain, 0.5f);
            Assert.AreEqual(PetAction.Nap, brain.Current);
        }

        [Test]
        public void CallingASleepingPetMakesItStretchFirst()
        {
            PetBrain brain = With(energy: 0.1f);
            Run(brain, 1f);
            Assert.AreEqual(PetAction.Nap, brain.Current);
            brain.Wake();
            Assert.AreEqual(PetAction.Stretch, brain.Current);
        }

        [Test]
        public void HungryPetEatsOfferedFood()
        {
            PetBrain brain = With(hunger: 0.8f);
            Run(brain, 0.5f, new Senses { foodAvailable = true });
            Assert.AreEqual(PetAction.Eat, brain.Current);
        }

        [Test]
        public void MealCountsOnceAndOnlyAfterTheWalk()
        {
            PetBrain brain = With(hunger: 0.9f);
            int meals = 0;
            brain.Ate += () => meals++;
            Run(brain, 10f, new Senses { foodAvailable = true, travellingToFood = true });
            Assert.AreEqual(PetAction.Eat, brain.Current);
            Assert.AreEqual(0, meals);
            // The game removes the bowl once it has been eaten.
            for (int i = 0; i < 270; i++) brain.Tick(1f / 60f, new Senses { foodAvailable = meals == 0 });
            Assert.AreEqual(1, meals);
            Assert.AreNotEqual(PetAction.Eat, brain.Current);
        }

        [Test]
        public void PlayEndsEvenWhileStillRequested()
        {
            PetBrain brain = With();
            Run(brain, 0.5f, new Senses { playRequested = true });
            Assert.AreEqual(PetAction.Play, brain.Current);
            bool left = false;
            brain.Changed += (from, to) => left |= from == PetAction.Play;
            Run(brain, 7f, new Senses { playRequested = true });
            Assert.IsTrue(left);
        }

        [Test]
        public void LonelyPetSeeksAMovingCursor()
        {
            PetBrain brain = With(affection: 0.1f);
            Run(brain, 4f, new Senses { cursorMoving = true }); // Idle is held for 3 s first
            Assert.AreEqual(PetAction.SeekCursor, brain.Current);
        }

        [Test]
        public void NeedsStayInRangeOverAnHour()
        {
            PetBrain brain = With();
            Run(brain, 3600f);
            PetNeeds n = brain.Needs;
            foreach (float v in new[] { n.hunger, n.energy, n.affection, n.curiosity }) Assert.That(v, Is.InRange(0f, 1f));
        }
    }
}

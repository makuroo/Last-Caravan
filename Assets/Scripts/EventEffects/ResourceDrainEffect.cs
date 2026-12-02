using UnityEngine;

[System.Serializable]
public class ResourceDrainEffect : Effects
{
    [SerializeField] private ResourceType _resourceType;
    [SerializeField] private float _amount;

    public override void ApplyEffect(RunController controller)
    {
        if (_resourceType == ResourceType.Supplies)
        {
            controller.Runstate.SuppliesDrainMultiplier += _amount;
        }
    }
}
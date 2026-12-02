using UnityEngine;

[System.Serializable]
public class ResourceEffect : Effects
{
    [SerializeField] private ResourceType _resourceType;
    [SerializeField] private int _amount;

    public override void ApplyEffect(RunController controller)
    {
        if (controller)
        {
            if (!controller.ResourceController.TryUpdateResource(_resourceType, _amount))
            {
                Debug.LogWarning(_resourceType + " has not been updated");
            }
        }
    }

    public override string GetDescription()
    {
        string sign = _amount > 0 ? "+" : "";

        return $"{_resourceType} {sign} {_amount}";
    }
}
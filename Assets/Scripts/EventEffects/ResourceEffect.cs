using UnityEngine;
using UnityEngine.Serialization;

[System.Serializable]
public class ResourceEffect : Effects
{
    [SerializeField] private ResourceType _resourceType;
    [SerializeField] private int _amount;

    public override void ApplyEffect()
    {
        if (ResourceManager.Instance)
        {
            if (!ResourceManager.Instance.TryUpdateResource(_resourceType, _amount))
            {
                Debug.LogWarning(_resourceType + " has not been updated");
            }
        }
    }
}

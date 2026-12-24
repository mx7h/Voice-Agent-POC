import { useId, useState, useMemo } from "react";
import { Plus } from "lucide-react";
import toast from "react-hot-toast";
import type {
  MenuItem,
  ModifierGroup,
  ModifierOption,
  ModifierSelection,
  SelectedModifier,
} from "@/types";
import { formatCurrency } from "@/lib/format";
import { useAppDispatch } from "@/redux/hooks";
import { ensureSession } from "@/redux/slices/sessionSlice";
import { addToCart } from "@/redux/slices/cartSlice";
import { getErrorMessage, isSessionNotFound } from "@/lib/errors";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

const selectionLimits = (group: ModifierGroup) => ({
  min: Math.max(group.required ? 1 : 0, Number(group.minSelection ?? 0)),
  max: group.maxSelection ?? (group.multiple ? Infinity : 1),
});

const isSameOption = (a: ModifierSelection, b: ModifierSelection) =>
  a.groupName === b.groupName && a.optionName === b.optionName;

// "Select 1", "Select 1 to 3", "Select up to 2" or "Optional" (no upper limit).
const selectionHint = ({ min, max }: { min: number; max: number }) => {
  if (min === max) return `Select ${min}`;
  if (max === Infinity) return min > 0 ? `Select at least ${min}` : "Optional";
  return min > 0 ? `Select ${min} to ${max}` : `Select up to ${max}`;
};

// The option itself plus every option nested in its sub-groups, as (groupName, optionName) pairs.
const withNestedOptions = (groupName: string, option: ModifierOption): ModifierSelection[] => [
  { groupName, optionName: option.name },
  ...(option.modifierGroups ?? []).flatMap((subGroup) =>
    subGroup.options.flatMap((subOption) => withNestedOptions(subGroup.name, subOption)),
  ),
];

interface ModifierGroupProps {
  group: ModifierGroup;
  selections: SelectedModifier[];
  onToggle: (option: ModifierOption, group: ModifierGroup, checked: boolean) => void;
}

function ModifierGroupSelector({ group, selections, onToggle }: ModifierGroupProps) {
  const selectedOptions = selections.filter((s) => s.groupName === group.name);
  const { min: minSel, max: maxSel } = selectionLimits(group);
  const isMultiple = group.multiple || maxSel > 1;
  // Nested groups may reuse a name, so radio buttons get a per-instance name.
  const inputName = useId();

  return (
    <fieldset className="rounded-lg border border-border bg-muted/40 p-3">
      <legend className="sr-only">
        {group.name}
        {group.required ? ", required" : ""}
      </legend>
      <div aria-hidden className="mb-2 flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-foreground">
          {group.name}
          {group.required && (
            <span className="ml-1 text-xs font-normal text-destructive">(Required)</span>
          )}
        </p>
        <span className="text-xs text-muted-foreground">
          {selectionHint({ min: minSel, max: maxSel })}
        </span>
      </div>

      <div className="space-y-2.5">
        {group.options.map((option) => {
          const isSelected = selectedOptions.some((s) => s.optionName === option.name);
          const reachedMax = selectedOptions.length >= maxSel;
          const isDisabled = !isSelected && reachedMax;

          const handleToggle = (checked: boolean) => {
            const isSingleSelect = !group.multiple && maxSel === 1;

            // For radio/single-select groups, selecting one option should replace the previous one
            if (checked && isSingleSelect) {
              selectedOptions.forEach((selectedOption) => {
                const previousOption = group.options.find(
                  (option) => option.name === selectedOption.optionName,
                );

                if (previousOption && previousOption.name !== option.name) {
                  onToggle(previousOption, group, false);
                }
              });

              onToggle(option, group, true);
              return;
            }

            // For multi-select groups, block selection after max limit
            if (checked && reachedMax) {
              return;
            }

            onToggle(option, group, checked);
          };

          return (
            <div key={option.name} className="space-y-2">
              <label
                className={`flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm transition ${
                  isSelected
                    ? "border-primary bg-primary/5 font-medium"
                    : "border-border hover:bg-accent/50"
                } ${isDisabled ? "opacity-50 cursor-not-allowed" : ""}`}
              >
                <div className="flex items-center gap-2">
                  <input
                    type={isMultiple ? "checkbox" : "radio"}
                    name={inputName}
                    checked={isSelected}
                    disabled={isDisabled}
                    onChange={(e) => handleToggle(e.target.checked)}
                    className="h-4 w-4 cursor-pointer accent-primary"
                  />
                  <span>{option.name}</span>
                </div>
                {option.price > 0 && (
                  <span className="text-muted-foreground">+{formatCurrency(option.price)}</span>
                )}
              </label>

              {/* Recursive rendering of nested groups (submodifiers) if option is selected */}
              {isSelected && option.modifierGroups && option.modifierGroups.length > 0 && (
                <div className="ml-4 pl-3 border-l border-border space-y-3 pt-1">
                  {option.modifierGroups.map((subGroup) => (
                    <ModifierGroupSelector
                      key={subGroup.name}
                      group={subGroup}
                      selections={selections}
                      onToggle={onToggle}
                    />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}

export default function MenuItemCard({ item }: { item: MenuItem }) {
  const dispatch = useAppDispatch();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [selections, setSelections] = useState<SelectedModifier[]>([]);
  const disabled = item.available === false;

  const hasModifiers = item.modifierGroups && item.modifierGroups.length > 0;

  const handleToggleOption = (option: ModifierOption, group: ModifierGroup, checked: boolean) => {
    if (checked) {
      const newSelection: SelectedModifier = {
        groupName: group.name,
        optionName: option.name,
        price: option.price,
      };
      setSelections((prev) => [...prev, newSelection]);
    } else {
      // Deselecting option: remove it AND any nested selections within its submodifier groups
      const toDeselect = withNestedOptions(group.name, option);
      setSelections((prev) => prev.filter((s) => !toDeselect.some((d) => isSameOption(d, s))));
    }
  };

  // Find all currently visible modifier groups (including active submodifier groups)
  const visibleGroups = useMemo(() => {
    const groups: ModifierGroup[] = [];

    const traverse = (grp: ModifierGroup) => {
      groups.push(grp);
      // For each option in this group, check if it's selected and has sub-groups
      const selectedOptionNames = selections
        .filter((s) => s.groupName === grp.name)
        .map((s) => s.optionName);

      for (const opt of grp.options) {
        if (selectedOptionNames.includes(opt.name) && opt.modifierGroups) {
          opt.modifierGroups.forEach(traverse);
        }
      }
    };

    if (item.modifierGroups) {
      item.modifierGroups.forEach(traverse);
    }
    return groups;
  }, [item.modifierGroups, selections]);

  // The first visible group whose selection count is out of bounds; none means the item is valid.
  const invalidGroup = useMemo(() => {
    return visibleGroups.find((group) => {
      const selectedCount = selections.filter((s) => s.groupName === group.name).length;
      const { min, max } = selectionLimits(group);
      return selectedCount < min || selectedCount > max;
    });
  }, [visibleGroups, selections]);

  const totalPrice = useMemo(() => {
    const modifiersTotal = selections.reduce((sum, s) => sum + s.price, 0);
    return item.basePrice + modifiersTotal;
  }, [item.basePrice, selections]);

  // The backend prices the item from the menu, so only the chosen option names are sent.
  const addToSession = async () => {
    const sessionId = await dispatch(ensureSession()).unwrap();
    await dispatch(
      addToCart({
        sessionId,
        menuId: item._id,
        quantity: 1,
        selectedModifiers: selections.map(({ groupName, optionName }) => ({
          groupName,
          optionName,
        })),
      }),
    ).unwrap();
  };

  const onAdd = async () => {
    setAdding(true);
    try {
      await addToSession().catch((e) => {
        if (!isSessionNotFound(e)) throw e;
        // The stored session expired and the store has already dropped it: start a new one, retry once.
        return addToSession();
      });

      toast.success(`${item.name} added`);
      setDialogOpen(false);
      setSelections([]);
    } catch (e) {
      toast.error(getErrorMessage(e, "Failed to add"));
    } finally {
      setAdding(false);
    }
  };

  const handleOpenClick = () => {
    if (hasModifiers) {
      setSelections([]);
      setDialogOpen(true);
    } else {
      void onAdd();
    }
  };

  return (
    <>
      <div className="flex h-full items-start justify-between gap-3 rounded-lg border border-border bg-card p-3">
        <div className="min-w-0">
          <p className="font-medium">{item.name}</p>
          {item.description && (
            <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">{item.description}</p>
          )}
          <p className="mt-1 text-sm font-semibold">
            {formatCurrency(item.basePrice)}
            {hasModifiers && (
              <span className="ml-1 text-xs font-normal text-muted-foreground">(Customizable)</span>
            )}
          </p>
          {disabled && <p className="text-xs font-medium text-destructive">Unavailable today</p>}
        </div>
        <Button
          size="icon"
          className="shrink-0"
          onClick={handleOpenClick}
          disabled={disabled || adding}
          aria-label={`Add ${item.name}`}
        >
          <Plus aria-hidden />
        </Button>
      </div>

      {hasModifiers && (
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent className="flex max-h-[90dvh] w-[calc(100%-1rem)] max-w-md flex-col gap-0 overflow-hidden rounded-lg p-0">
            <DialogHeader className="border-b border-border p-4 pr-12 text-left">
              <DialogTitle className="text-base font-semibold">Customize {item.name}</DialogTitle>
              <DialogDescription>{item.description ?? "Choose your options."}</DialogDescription>
            </DialogHeader>

            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
              {item.modifierGroups?.map((group) => (
                <ModifierGroupSelector
                  key={group.name}
                  group={group}
                  selections={selections}
                  onToggle={handleToggleOption}
                />
              ))}
            </div>

            <DialogFooter className="flex-row items-center justify-between gap-4 border-t border-border bg-muted/20 p-4 sm:justify-between">
              <div aria-live="polite">
                <p className="text-base font-bold">{formatCurrency(totalPrice)}</p>
                <p className="text-xs text-muted-foreground">
                  {invalidGroup
                    ? `${invalidGroup.name}: ${selectionHint(selectionLimits(invalidGroup)).toLowerCase()}`
                    : "Total price"}
                </p>
              </div>
              <Button onClick={onAdd} disabled={!!invalidGroup || adding}>
                {adding ? "Adding..." : "Add to cart"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}

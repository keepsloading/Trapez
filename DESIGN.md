# Trapez design language

Trapez uses the orientation of a trapezium as a visual cue for the role of an element.

## Shape conventions

### Inverted trapezium: information

Wide at the top and narrow at the bottom. Used for surfaces that present information, including the page label, budget gauge, balance summary, and grouped transaction panels.

### Upright trapezium: action

Narrow at the top and wide at the bottom. Used for interactive surfaces, including buttons, filters, search, form controls, and the bottom navigation.

## Where the shapes are defined

The CSS utilities live in [`artifacts/sorts-me/src/index.css`](./artifacts/sorts-me/src/index.css):

| Utility | Shape | Example use |
| --- | --- | --- |
| `.trapezium-info` | Inverted | Page labels and information tabs |
| `.trapezium-info-frame` | Inverted outline | Summary panels and transaction groups |
| `.trapezium-action` | Upright | Buttons, filters, search, and navigation |
| `.trapezium-action-frame` | Upright outline | Editable settings panels |

The expense-tracker interface is an example of the design system in use. The shapes express a design intention; they are not a claim that the system has been usability-tested.

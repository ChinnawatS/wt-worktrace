import { forwardRef, useRef, type ComponentPropsWithoutRef, type MouseEvent } from 'react';

interface Props extends Omit<ComponentPropsWithoutRef<'dialog'>, 'onClick' | 'onPointerDown'> {
  dismissible?: boolean;
}

function isBackdrop(event: MouseEvent<HTMLDialogElement>) {
  if (event.target !== event.currentTarget) return false;
  const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect();
  return event.clientX < left || event.clientX >= right || event.clientY < top || event.clientY >= bottom;
}

const BackdropDialog = forwardRef<HTMLDialogElement, Props>(function BackdropDialog(
  { dismissible = true, ...props }, ref,
) {
  const beganOutside = useRef(false);

  return (
    <dialog {...props} ref={ref}
            onPointerDown={(event) => { beganOutside.current = isBackdrop(event); }}
            onClick={(event) => {
              if (dismissible && beganOutside.current && isBackdrop(event)) event.currentTarget.close();
              beganOutside.current = false;
            }} />
  );
});

export default BackdropDialog;

#include <X11/Xlib.h>
#include <X11/extensions/XTest.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>

int main(int argc, char **argv) {
  Display *display = XOpenDisplay(NULL);
  if (!display) {
    fprintf(stderr, "Could not connect to the X11 display.\n");
    return 2;
  }

  if (argc != 5 || strcmp(argv[1], "click") != 0) {
    fprintf(stderr, "Usage: native-x11-input click X Y BUTTON\n");
    XCloseDisplay(display);
    return 1;
  }

  int x = atoi(argv[2]);
  int y = atoi(argv[3]);
  int button = atoi(argv[4]);
  XTestFakeMotionEvent(display, DefaultScreen(display), x, y, CurrentTime);
  XTestFakeButtonEvent(display, button, True, CurrentTime);
  XTestFakeButtonEvent(display, button, False, CurrentTime);
  XFlush(display);
  usleep(350000);
  XCloseDisplay(display);
  return 0;
}

import greenfoot.*;
public class Laser extends Actor {
    public void act() {
        if(isTouching(Zee.class)) {
            if (getWorld() instanceof Level1) {
                Greenfoot.setWorld(new Level1());
            } else if (getWorld() instanceof Level2) {
                Greenfoot.setWorld(new Level2());
            } else if (getWorld() instanceof Level3) {
                Greenfoot.setWorld(new Level3());
            } else if (getWorld() instanceof Level4) {
                Greenfoot.setWorld(new Level4());
            } else if (getWorld() instanceof Level5) {
                Greenfoot.setWorld(new Level5()); 
            } else if (getWorld() instanceof Final) {
                Greenfoot.setWorld(new Final());
            }
        }    
    }
}